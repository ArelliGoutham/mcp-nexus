import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import PineConnectAuthPage from './page.js';

describe('PineConnectAuthPage', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000';
    delete process.env.NEXT_PUBLIC_AUTH_MODE;
  });

  afterEach(() => {
    cleanup();
    delete process.env.NEXT_PUBLIC_AUTH_MODE;
  });

  it('renders OAuth entry actions for a provided AI client', async () => {
    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';

    const element = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        redirect_uri: 'https://chat.openai.com/aip/plugin',
      }),
    });

    render(element);

    expect(screen.getByRole('heading', { name: 'Connect Pine Connect' })).toBeTruthy();
    expect(screen.getByText('ChatGPT')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toContain(
      '/auth/keycloak/start?mode=login',
    );
    expect(screen.getByRole('link', { name: 'Create account' }).getAttribute('href')).toContain(
      '/auth/keycloak/start?mode=register',
    );
    expect(screen.queryByRole('button', { name: 'Continue as local test user' })).toBeNull();
  });

  it('renders local dev-auth as the primary account action when public auth mode is dev', async () => {
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const element = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        redirect_uri: 'https://chat.openai.com/aip/plugin',
      }),
    });

    render(element);

    expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Create account' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Continue as local test user' })).toBeTruthy();
  });

  it('renders Keycloak actions without local dev-auth when public auth mode is keycloak', async () => {
    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';

    const element = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        redirect_uri: 'https://chat.openai.com/aip/plugin',
      }),
    });

    render(element);

    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toContain(
      '/auth/keycloak/start?mode=login',
    );
    expect(screen.getByRole('link', { name: 'Create account' }).getAttribute('href')).toContain(
      '/auth/keycloak/start?mode=register',
    );
    expect(screen.queryByRole('button', { name: 'Continue as local test user' })).toBeNull();
  });

  it('uses safe defaults and does not expose sensitive OAuth values', async () => {
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const element = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        code: 'raw-auth-code',
        state: 'raw-state-value',
        token: 'raw-token-value',
      }),
    });

    render(element);

    expect(screen.getByText('AI client')).toBeTruthy();
    expect(screen.getByDisplayValue('mcp:tools')).toBeTruthy();
    expect(screen.getByDisplayValue('unknown')).toBeTruthy();
    expect(screen.queryByText('raw-auth-code')).toBeNull();
    expect(screen.queryByText('raw-state-value')).toBeNull();
    expect(screen.queryByText('raw-token-value')).toBeNull();
  });

  it('preserves OAuth request fields in links and posts API contract field names', async () => {
    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';

    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'Claude Desktop',
        client_type: 'desktop',
        redirect_uri: 'https://claude.ai/oauth/callback',
        scope: 'mcp:tools mcp:resources',
      }),
    });

    render(keycloakElement);

    const signInHref = screen.getByRole('link', { name: 'Sign in' }).getAttribute('href') ?? '';
    const createHref =
      screen.getByRole('link', { name: 'Create account' }).getAttribute('href') ?? '';

    expect(signInHref).toContain('redirect_uri=https%3A%2F%2Fclaude.ai%2Foauth%2Fcallback');
    expect(signInHref).toContain('client_name=Claude+Desktop');
    expect(signInHref).toContain('client_type=desktop');
    expect(signInHref).toContain('scope=mcp%3Atools+mcp%3Aresources');
    expect(createHref).toContain('client_type=desktop');

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'Claude Desktop',
        client_type: 'desktop',
        redirect_uri: 'https://claude.ai/oauth/callback',
        scope: 'mcp:tools mcp:resources',
      }),
    });

    render(devElement);

    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(form?.getAttribute('method')).toBe('post');
    expect(form?.getAttribute('action')).toBe('http://localhost:4000/auth/dev/continue');
    expect(form?.querySelector('input[name="redirectUri"]')?.getAttribute('value')).toBe(
      'https://claude.ai/oauth/callback',
    );
    expect(form?.querySelector('input[name="clientName"]')?.getAttribute('value')).toBe(
      'Claude Desktop',
    );
    expect(form?.querySelector('input[name="clientType"]')?.getAttribute('value')).toBe('claude');
    expect(form?.querySelector('input[name="requestedScopes"]')?.getAttribute('value')).toBe(
      'mcp:tools mcp:resources',
    );
    expect(form?.querySelector('input[name="redirect_uri"]')).toBeNull();
    expect(form?.querySelector('input[name="client_name"]')).toBeNull();
    expect(form?.querySelector('input[name="client_type"]')).toBeNull();
    expect(form?.querySelector('input[name="scope"]')).toBeNull();
  });

  it('submits valid explicit local dev-auth client types without changing them', async () => {
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const element = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'OpenAI connector',
        client_type: 'chatgpt',
      }),
    });

    render(element);

    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(form?.querySelector('input[name="clientType"]')?.getAttribute('value')).toBe('chatgpt');
  });

  it('includes a hidden returnTo field for local dev-auth when return_to is present', async () => {
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';
    const returnTo =
      '/oauth/authorize?response_type=code&client_id=pc_client_test&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=mcp%3Atools&state=client-state-value';

    const element = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        redirect_uri: 'https://chat.openai.com/aip/plugin',
        return_to: returnTo,
      }),
    });

    render(element);

    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(form?.querySelector('input[name="returnTo"]')?.getAttribute('value')).toBe(returnTo);
  });
});
