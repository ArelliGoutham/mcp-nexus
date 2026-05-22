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
      /preview-only/i,
    );
  });

  it('keeps preview controls disabled even when the playground is enabled', () => {
    process.env.PLAYGROUND_ENABLED = 'true';
    process.env.PLAYGROUND_EXECUTION_MODE = 'sandbox';

    render(<PlaygroundHomePage />);

    expect(screen.getByRole('combobox', { name: /^scenario$/i })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: /actor context/i })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: /^connector$/i })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: /^tool$/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /run simulation preview only/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /export preview only/i })).toBeDisabled();
    expect(screen.getAllByText(/preview-only until server routes are added/i).length).toBeGreaterThan(
      0,
    );
  });

  it('renders simulated transcript, json-rpc, disabled policy trace, and sanitized evidence without secrets', () => {
    render(<PlaygroundHomePage />);

    expect(screen.getByText(/Generic MCP client/i)).toBeInTheDocument();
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
    expect(screen.getByRole('button', { name: /run simulation preview only/i })).toBeDisabled();
  });

  it('keeps the playground disabled and production-blocked states visible', () => {
    render(<PlaygroundHomePage />);

    expect(screen.getByText(/Playground disabled/i)).toBeInTheDocument();
    expect(screen.getByText(/Set PLAYGROUND_ENABLED=true/i)).toBeInTheDocument();
    expect(screen.getByText(/Production execution blocked/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /run simulation preview only/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /export preview only/i })).toBeDisabled();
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
    expect(screen.getByRole('combobox', { name: /^scenario$/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /run simulation preview only/i })).toBeDisabled();
  });

  it('uses aria naming rather than title attributes for accessible regions', () => {
    render(<PlaygroundHomePage />);

    expect(document.querySelectorAll('section[title]')).toHaveLength(0);
    expect(document.querySelector('.playground-workbench.is-simulation')).toBeInTheDocument();
  });
});
