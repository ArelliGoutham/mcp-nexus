import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import PlaygroundHomePage, * as playgroundPageModule from './page.js';

const getFetchUrl = (input: RequestInfo | URL): string => {
  if (typeof input === 'string') {
    return input;
  }

  if (input instanceof URL) {
    return input.toString();
  }

  return input.url;
};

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
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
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
      screen.getByRole('heading', { name: /mcp simulation workbench/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /mcp nexus playground home/i })).toBeInTheDocument();
    expect(screen.getByText(/Playground disabled/i)).toBeInTheDocument();
    expect(screen.getByText('simulation')).toBeInTheDocument();
    expect(screen.getByText(/Production execution blocked/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /run simulation/i })).toBeDisabled();
  });

  it('renders every required standalone playground panel', () => {
    render(<PlaygroundHomePage />);

    expect(screen.getByRole('region', { name: /scenario catalog/i })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /actor and context/i })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /connector and tool/i })).toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: /simulated ai-client transcript/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /mcp json-rpc viewer/i })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /policy decision trace/i })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /evidence preview/i })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /playground disabled state/i })).toBeInTheDocument();
  });

  it('renders scenario, actor, connector, and tool selectors as labelled controls', () => {
    render(<PlaygroundHomePage />);

    expect(screen.getByRole('combobox', { name: /^scenario$/i })).toHaveValue(
      'allowed-tools-call',
    );
    expect(screen.getByRole('combobox', { name: /actor context/i })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /^connector$/i })).toHaveValue(
      'mock_records_connector',
    );
    expect(screen.getByRole('combobox', { name: /^tool$/i })).toHaveValue('mock_search_records');
    expect(screen.getByRole('combobox', { name: /^tool$/i })).toHaveAccessibleDescription(
      /local run controls/i,
    );
  });

  it('enables simulation controls when the playground is enabled', () => {
    process.env.PLAYGROUND_ENABLED = 'true';
    process.env.PLAYGROUND_EXECUTION_MODE = 'sandbox';

    render(<PlaygroundHomePage />);

    expect(screen.getByRole('combobox', { name: /^scenario$/i })).toBeEnabled();
    expect(screen.getByRole('combobox', { name: /client profile/i })).toBeEnabled();
    expect(screen.getByRole('combobox', { name: /actor context/i })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /^connector$/i })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: /^tool$/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /run simulation/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /export evidence preview/i })).toBeDisabled();
    expect(screen.queryByText(/preview-only until server routes are added/i)).not.toBeInTheDocument();
  });

  it('creates a run, simulates the next step, and renders sanitized evidence from playground APIs', async () => {
    process.env.PLAYGROUND_ENABLED = 'true';
    process.env.PLAYGROUND_EXECUTION_MODE = 'simulation';
    const run = {
      id: 'run_test_1',
      scenarioId: 'allowed-tools-call',
      clientProfileId: 'generic_mcp_client',
      status: 'running' as const,
      createdAt: '2026-05-23T00:00:00.000Z',
      updatedAt: '2026-05-23T00:00:01.000Z',
      stepCount: 1,
      maxSteps: 8,
      evidenceBytes: 512,
    };
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = getFetchUrl(input);
      const method = init?.method ?? 'GET';

      if (url === '/api/playground/runs' && method === 'POST') {
        return Promise.resolve(Response.json(
          {
            ok: true,
            requestId: 'req_create',
            data: {
              run: {
                ...run,
                status: 'created',
                stepCount: 0,
                evidenceBytes: 0,
              },
            },
          },
          { status: 201 },
        ));
      }

      if (url === '/api/playground/runs/run_test_1/steps' && method === 'POST') {
        return Promise.resolve(Response.json({
          ok: true,
          requestId: 'req_step',
          data: {
            run,
            step: {
              id: 'step_test_1',
              index: 1,
              scenarioStepId: 'tools-call-allowed',
              label: 'Call allowed mock search',
              kind: 'client_request',
              decision: 'allowed',
              reasonCode: 'permission_and_scope_allowed',
              mcpMessages: [{ label: 'tools/call', method: 'tools/call' }],
              trace: [{ id: 'trace_1', gate: 'permission', outcome: 'pass' }],
              createdAt: '2026-05-23T00:00:01.000Z',
            },
          },
        }));
      }

      if (url === '/api/playground/runs/run_test_1/evidence' && method === 'GET') {
        return Promise.resolve(Response.json({
          ok: true,
          requestId: 'req_evidence',
          data: {
            run,
            evidence: {
              title: 'Synthetic evidence preview',
              format: 'playground-sanitized-json',
              byteLength: 256,
              generatedAt: '2026-05-23T00:00:02.000Z',
              summary: {
                scenarioId: 'allowed-tools-call',
                clientProfileId: 'generic_mcp_client',
                runId: 'run_test_1',
                stepCount: 1,
                status: 'running',
              },
              steps: [{ label: 'Call allowed mock search', reasonCode: 'permission_and_scope_allowed' }],
            },
          },
        }));
      }

      return Promise.resolve(Response.json({ ok: false }, { status: 500 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<PlaygroundHomePage />);

    fireEvent.click(screen.getByRole('button', { name: /run simulation/i }));

    await waitFor(() => {
      expect(screen.getByText(/Run run_test_1/i)).toBeInTheDocument();
      expect(screen.getByText(/Call allowed mock search/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /export evidence preview/i }));

    await waitFor(() => {
      expect(screen.getByText(/playground-sanitized-json/i)).toBeInTheDocument();
      expect(screen.getAllByText(/permission_and_scope_allowed/i).length).toBeGreaterThan(0);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/playground/runs',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          scenarioId: 'allowed-tools-call',
          clientProfileId: 'generic_mcp_client',
        }),
      }),
    );
    expect(document.body.textContent ?? '').not.toMatch(/Bearer\s+|access[_-]?token|cookie:/i);
  });

  it('renders safe API errors without leaking request input', async () => {
    process.env.PLAYGROUND_ENABLED = 'true';
    const fetchMock = vi.fn(() =>
      Promise.resolve(Response.json(
        {
          ok: false,
          requestId: 'req_blocked',
          error: {
            code: 'playground_disabled',
            message: 'Playground is disabled.',
            safeReason: 'Set PLAYGROUND_ENABLED=true for this standalone service.',
          },
        },
        { status: 403 },
      )),
    );
    vi.stubGlobal('fetch', fetchMock);

    render(<PlaygroundHomePage />);

    fireEvent.click(screen.getByRole('button', { name: /run simulation/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Playground is disabled/i);
      expect(screen.getByRole('alert')).toHaveTextContent(/Set PLAYGROUND_ENABLED=true/i);
    });
    expect(screen.getByRole('alert')).not.toHaveTextContent(/allowed-tools-call/i);
  });

  it('renders simulated transcript, json-rpc, disabled policy trace, and sanitized evidence without secrets', () => {
    render(<PlaygroundHomePage />);

    expect(screen.getAllByText(/Generic MCP client/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/"jsonrpc": "2.0"/i)).toBeInTheDocument();
    expect(screen.getByText(/"name": "mock_search_records"/i)).toBeInTheDocument();
    expect(screen.getAllByText(/mock_search_records/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/playground_disabled/i)).toHaveLength(2);
    expect(screen.queryByText(/permission_and_scope_allowed/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Synthetic evidence preview/i)).toBeInTheDocument();
    expect(screen.getByText(/raw prompts/i)).toBeInTheDocument();

    const renderedText = document.body.textContent ?? '';
    expect(renderedText).not.toMatch(/Bearer\s+/i);
    expect(renderedText).not.toMatch(/refresh[_-]?token/i);
    expect(renderedText).not.toMatch(/access[_-]?token/i);
    expect(renderedText).not.toMatch(/api[_-]?key/i);
    expect(renderedText).not.toMatch(/set-cookie|cookie:/i);
    expect(renderedText).not.toMatch(/postgres(?:ql)?:\/\//i);
    expect(renderedText).not.toMatch(/redis(?:s)?:\/\//i);
    expect(renderedText).not.toMatch(/mock_record\.search/i);
  });

  it('renders a fail-closed workbench state when production execution is requested', () => {
    process.env.PLAYGROUND_ENABLED = 'true';
    process.env.PLAYGROUND_ALLOW_PRODUCTION_EXECUTION = 'true';

    render(<PlaygroundHomePage />);

    expect(screen.getByText(/Playground enabled/i)).toBeInTheDocument();
    expect(screen.getByText(/Production execution rejected/i)).toBeInTheDocument();
    expect(screen.getAllByText(/production_execution_blocked/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/permission_and_scope_allowed/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /run simulation/i })).toBeEnabled();
  });

  it('keeps the playground disabled and production-blocked states visible', () => {
    render(<PlaygroundHomePage />);

    expect(screen.getByText(/Playground disabled/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Set PLAYGROUND_ENABLED=true/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Production execution blocked/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /run simulation/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /export evidence preview/i })).toBeDisabled();
  });

  it('does not render links to existing portals from the playground shell', () => {
    render(<PlaygroundHomePage />);

    const hrefs = Array.from(document.querySelectorAll('a')).map((link) =>
      link.getAttribute('href'),
    );
    expect(hrefs).toEqual(['/']);
    expect(screen.queryByRole('link', { name: /admin/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /developer/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^docs$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /connectors portal/i })).not.toBeInTheDocument();
  });

  it('renders configured runtime state from environment values', () => {
    process.env.PLAYGROUND_ENABLED = 'true';
    process.env.PLAYGROUND_EXECUTION_MODE = 'sandbox';
    process.env.PLAYGROUND_ALLOW_PRODUCTION_EXECUTION = 'false';

    render(<PlaygroundHomePage />);

    expect(screen.getByText(/Playground enabled/i)).toBeInTheDocument();
    expect(screen.getByText('sandbox')).toBeInTheDocument();
    expect(screen.getByText(/Production execution blocked/i)).toBeInTheDocument();
    expect(screen.getByText(/permission_and_scope_allowed/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Sandbox local\/mock mode/i).length).toBeGreaterThan(0);
    expect(document.querySelector('.playground-workbench.is-sandbox')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /^scenario$/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /run simulation/i })).toBeEnabled();
  });

  it('uses aria naming rather than title attributes for accessible regions', () => {
    render(<PlaygroundHomePage />);

    expect(document.querySelectorAll('section[title]')).toHaveLength(0);
    expect(document.querySelector('.playground-workbench.is-simulation')).toBeInTheDocument();
  });
});
