import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import PineConnectAuthPage from './page.js';

describe('PineConnectAuthPage', () => {
  beforeEach(() => {
    process.env.APP_BASE_URL = 'http://localhost:3000';
    process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000';
    delete process.env.NEXT_PUBLIC_AUTH_MODE;
  });

  afterEach(() => {
    cleanup();
    delete process.env.APP_BASE_URL;
    delete process.env.NEXT_PUBLIC_AUTH_MODE;
  });

  function encodeRepeated(value: string, passes: number): string {
    let encoded = value;
    for (let pass = 0; pass < passes; pass += 1) {
      encoded = encodeURIComponent(encoded);
    }

    return encoded;
  }

  it('renders OAuth entry actions for a provided AI client', async () => {
    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';

    const element = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        redirect_uri: 'https://chat.openai.com/aip/plugin',
      }),
    });

    render(element);

    expect(screen.getByText('Secure MCP authorization')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Connect MCP Nexus' })).toBeTruthy();
    expect(screen.getByText('ChatGPT')).toBeTruthy();
    expect(document.querySelector('.pc-auth-card')).toBeTruthy();
    expect(document.querySelector('.pc-auth-summary')).toBeTruthy();
    expect(document.querySelector('.mn-auth-context-card')).toBeTruthy();
    expect(screen.getByText('Authorization request')).toBeTruthy();
    expect(
      screen.getByText('Keycloak keeps credentials, MFA, and password reset outside MCP Nexus.'),
    ).toBeTruthy();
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

  it('adds prompt login only to the Keycloak sign-in URL when force login is requested', async () => {
    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';

    const element = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'Claude Desktop',
        force_login: 'true',
      }),
    });

    render(element);

    const signInHref = screen.getByRole('link', { name: 'Sign in' }).getAttribute('href') ?? '';
    const createHref =
      screen.getByRole('link', { name: 'Create account' }).getAttribute('href') ?? '';

    expect(signInHref).toContain('prompt=login');
    expect(createHref).not.toContain('prompt=login');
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
    expect(screen.getByDisplayValue('mcp:tools.read mcp:tools.call')).toBeTruthy();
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
    expect(signInHref).toContain('client_type=claude');
    expect(signInHref).toContain('scope=mcp%3Atools+mcp%3Aresources');
    expect(createHref).toContain('client_type=claude');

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

  it('sanitizes unsafe direct scope values before rendering links or hidden inputs', async () => {
    const unsafeScope = 'https://evil.example/callback?access_token=raw-scope-token';
    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';

    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        scope: unsafeScope,
      }),
    });

    const keycloakRender = render(keycloakElement);
    const signInHref = screen.getByRole('link', { name: 'Sign in' }).getAttribute('href') ?? '';

    expect(keycloakRender.container.innerHTML).not.toContain('raw-scope-token');
    expect(signInHref).not.toContain('raw-scope-token');
    expect(signInHref).toContain('scope=mcp%3Atools.read+mcp%3Atools.call');

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        scope: unsafeScope,
      }),
    });

    const devRender = render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(devRender.container.innerHTML).not.toContain('raw-scope-token');
    expect(form?.querySelector('input[name="requestedScopes"]')?.getAttribute('value')).toBe(
      'mcp:tools.read mcp:tools.call',
    );
  });

  it('sanitizes credential-shaped direct scope values before rendering links or hidden inputs', async () => {
    const unsafeScope = 'client_assertion=raw-client-assertion';
    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';

    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        scope: unsafeScope,
      }),
    });

    const keycloakRender = render(keycloakElement);
    const signInHref = screen.getByRole('link', { name: 'Sign in' }).getAttribute('href') ?? '';

    expect(keycloakRender.container.innerHTML).not.toContain('raw-client-assertion');
    expect(signInHref).not.toContain('raw-client-assertion');
    expect(signInHref).toContain('scope=mcp%3Atools.read+mcp%3Atools.call');

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        scope: unsafeScope,
      }),
    });

    const devRender = render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(devRender.container.innerHTML).not.toContain('raw-client-assertion');
    expect(form?.querySelector('input[name="requestedScopes"]')?.getAttribute('value')).toBe(
      'mcp:tools.read mcp:tools.call',
    );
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

  it('drops unsafe direct return_to values before rendering links or hidden inputs', async () => {
    const unsafeReturnTo = '/connectors?code=raw-code&state=raw-state';

    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
      }),
    });

    const keycloakRender = render(keycloakElement);

    expect(keycloakRender.container.innerHTML).not.toContain('raw-code');
    expect(keycloakRender.container.innerHTML).not.toContain('raw-state');
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).not.toContain(
      'return_to=',
    );

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
      }),
    });

    const devRender = render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(devRender.container.innerHTML).not.toContain('raw-code');
    expect(devRender.container.innerHTML).not.toContain('raw-state');
    expect(form?.querySelector('input[name="returnTo"]')).toBeNull();
  });

  it('drops direct return_to values with cookie or session query keys before rendering', async () => {
    const unsafeReturnTo = '/connectors?cookie=raw-cookie&session=raw-session-cookie';

    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
      }),
    });

    const keycloakRender = render(keycloakElement);

    expect(keycloakRender.container.innerHTML).not.toContain('raw-cookie');
    expect(keycloakRender.container.innerHTML).not.toContain('raw-session-cookie');
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).not.toContain(
      'return_to=',
    );

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
      }),
    });

    const devRender = render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(devRender.container.innerHTML).not.toContain('raw-cookie');
    expect(devRender.container.innerHTML).not.toContain('raw-session-cookie');
    expect(form?.querySelector('input[name="returnTo"]')).toBeNull();
  });

  it('drops direct return_to values with key or auth query keys before rendering', async () => {
    const unsafeReturnTo = '/connectors?private_key=raw-private-key&auth=raw-auth';

    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
      }),
    });

    const keycloakRender = render(keycloakElement);

    expect(keycloakRender.container.innerHTML).not.toContain('raw-private-key');
    expect(keycloakRender.container.innerHTML).not.toContain('raw-auth');
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).not.toContain(
      'return_to=',
    );

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
      }),
    });

    const devRender = render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(devRender.container.innerHTML).not.toContain('raw-private-key');
    expect(devRender.container.innerHTML).not.toContain('raw-auth');
    expect(form?.querySelector('input[name="returnTo"]')).toBeNull();
  });

  it('preserves benign direct return_to query keys containing auth or key substrings', async () => {
    const returnTo = '/connectors?author=docs&auth_boundary=public&keyboard=shortcuts';

    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: returnTo,
      }),
    });

    render(keycloakElement);

    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toContain(
      `return_to=${encodeURIComponent(returnTo)}`,
    );

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: returnTo,
      }),
    });

    render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(form?.querySelector('input[name="returnTo"]')?.getAttribute('value')).toBe(returnTo);
  });

  it('preserves safe OAuth authorize return_to fields before rendering', async () => {
    const returnTo =
      '/oauth/authorize?response_type=code&client_id=pc_client_test&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&resource=https%3A%2F%2Fapi.pineconnect.local%2Fmcp&scope=mcp%3Atools.read&state=opaque-client-state&code_challenge=pkce-code-challenge&code_challenge_method=S256';

    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: returnTo,
      }),
    });

    render(keycloakElement);

    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toContain(
      `return_to=${encodeURIComponent(returnTo)}`,
    );

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: returnTo,
      }),
    });

    render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(form?.querySelector('input[name="returnTo"]')?.getAttribute('value')).toBe(returnTo);
  });

  it('drops unsafe nested return_to URL values before rendering links or hidden inputs', async () => {
    const nestedUrl = 'https://evil.example/callback?code=raw-code&state=raw-state';
    const unsafeReturnTo = `/connectors?next=${encodeURIComponent(nestedUrl)}`;

    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
      }),
    });

    const keycloakRender = render(keycloakElement);

    expect(keycloakRender.container.innerHTML).not.toContain('raw-code');
    expect(keycloakRender.container.innerHTML).not.toContain('raw-state');
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).not.toContain(
      'return_to=',
    );

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
      }),
    });

    const devRender = render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(devRender.container.innerHTML).not.toContain('raw-code');
    expect(devRender.container.innerHTML).not.toContain('raw-state');
    expect(form?.querySelector('input[name="returnTo"]')).toBeNull();
  });

  it('drops bare nested return_to query navigation before rendering links or hidden inputs', async () => {
    const unsafeReturnTo = '/connectors?next=admin?code=raw-code&state=raw-state';

    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
      }),
    });

    const keycloakRender = render(keycloakElement);

    expect(keycloakRender.container.innerHTML).not.toContain('raw-code');
    expect(keycloakRender.container.innerHTML).not.toContain('raw-state');
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).not.toContain(
      'return_to=',
    );

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
      }),
    });

    const devRender = render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(devRender.container.innerHTML).not.toContain('raw-code');
    expect(devRender.container.innerHTML).not.toContain('raw-state');
    expect(form?.querySelector('input[name="returnTo"]')).toBeNull();
  });

  it('drops direct return_to values with bare nested navigation before rendering links or hidden inputs', async () => {
    const unsafeReturnTo = '/connectors?next=admin';

    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
      }),
    });

    render(keycloakElement);

    const signInHref = screen.getByRole('link', { name: 'Sign in' }).getAttribute('href') ?? '';
    expect(signInHref).not.toContain('return_to=');
    expect(signInHref).not.toContain('next=admin');

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
      }),
    });

    render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(form?.querySelector('input[name="returnTo"]')).toBeNull();
  });

  it('preserves direct return_to values with slash-bearing ordinary query values', async () => {
    const returnTo = '/connectors?view=admin/path';

    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: returnTo,
      }),
    });

    render(keycloakElement);

    const signInHref = screen.getByRole('link', { name: 'Sign in' }).getAttribute('href') ?? '';
    expect(signInHref).toContain(`return_to=${encodeURIComponent(returnTo)}`);

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: returnTo,
      }),
    });

    render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(form?.querySelector('input[name="returnTo"]')?.getAttribute('value')).toBe(returnTo);
  });

  it('preserves safe app return_to query values in links and hidden inputs', async () => {
    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';

    for (const returnTo of ['/connectors?view=list', '/connectors?category=food']) {
      cleanup();
      const keycloakElement = await PineConnectAuthPage({
        searchParams: Promise.resolve({
          client_name: 'ChatGPT',
          return_to: returnTo,
        }),
      });

      render(keycloakElement);

      expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toContain(
        `return_to=${encodeURIComponent(returnTo)}`,
      );

      cleanup();
      process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

      const devElement = await PineConnectAuthPage({
        searchParams: Promise.resolve({
          client_name: 'ChatGPT',
          return_to: returnTo,
        }),
      });

      render(devElement);
      const form = screen
        .getByRole('button', { name: 'Continue as local test user' })
        .closest('form');

      expect(form?.querySelector('input[name="returnTo"]')?.getAttribute('value')).toBe(returnTo);
      process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    }
  });

  it('preserves safe absolute Pine Connect return_to values before rendering', async () => {
    const returnTo =
      'http://localhost:4000/oauth/authorize?response_type=code&client_id=pc_client_test&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=mcp%3Atools.read&state=client-state-value';

    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: returnTo,
      }),
    });

    render(keycloakElement);

    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toContain(
      `return_to=${encodeURIComponent(returnTo)}`,
    );

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: returnTo,
      }),
    });

    render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(form?.querySelector('input[name="returnTo"]')?.getAttribute('value')).toBe(returnTo);
  });

  it('drops dot-relative nested return_to query navigation before rendering links or hidden inputs', async () => {
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    for (const nestedTarget of ['./admin?code=raw-code', '../admin?code=raw-code']) {
      cleanup();
      const element = await PineConnectAuthPage({
        searchParams: Promise.resolve({
          client_name: 'ChatGPT',
          return_to: `/connectors?next=${nestedTarget}`,
        }),
      });

      const rendered = render(element);
      const form = screen
        .getByRole('button', { name: 'Continue as local test user' })
        .closest('form');

      expect(rendered.container.innerHTML).not.toContain('raw-code');
      expect(form?.querySelector('input[name="returnTo"]')).toBeNull();
    }
  });

  it('drops unsafe percent-encoded nested return_to URL values before rendering links or hidden inputs', async () => {
    const nestedUrl = 'https://evil.example/callback?code=raw-code&state=raw-state';
    const unsafeReturnTo = `/connectors?next=${encodeURIComponent(encodeURIComponent(nestedUrl))}`;

    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
      }),
    });

    const keycloakRender = render(keycloakElement);

    expect(keycloakRender.container.innerHTML).not.toContain('raw-code');
    expect(keycloakRender.container.innerHTML).not.toContain('raw-state');
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).not.toContain(
      'return_to=',
    );

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
      }),
    });

    const devRender = render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(devRender.container.innerHTML).not.toContain('raw-code');
    expect(devRender.container.innerHTML).not.toContain('raw-state');
    expect(form?.querySelector('input[name="returnTo"]')).toBeNull();
  });

  it('drops unsafe deep percent-encoded nested return_to URL values before rendering links or hidden inputs', async () => {
    const nestedUrl = 'https://evil.example/callback?code=raw-code&state=raw-state';
    const unsafeReturnTo = `/connectors?next=${encodeRepeated(nestedUrl, 4)}`;

    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
      }),
    });

    const keycloakRender = render(keycloakElement);

    expect(keycloakRender.container.innerHTML).not.toContain('raw-code');
    expect(keycloakRender.container.innerHTML).not.toContain('raw-state');
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).not.toContain(
      'return_to=',
    );

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
      }),
    });

    const devRender = render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(devRender.container.innerHTML).not.toContain('raw-code');
    expect(devRender.container.innerHTML).not.toContain('raw-state');
    expect(form?.querySelector('input[name="returnTo"]')).toBeNull();
  });

  it('drops unsafe percent-encoded protocol-relative nested return_to URL values before rendering links or hidden inputs', async () => {
    const nestedUrl = '//evil.example/callback?code=raw-code&state=raw-state';
    const unsafeReturnTo = `/connectors?next=${encodeURIComponent(encodeURIComponent(nestedUrl))}`;

    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
      }),
    });

    const keycloakRender = render(keycloakElement);

    expect(keycloakRender.container.innerHTML).not.toContain('raw-code');
    expect(keycloakRender.container.innerHTML).not.toContain('raw-state');
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).not.toContain(
      'return_to=',
    );

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
      }),
    });

    const devRender = render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(devRender.container.innerHTML).not.toContain('raw-code');
    expect(devRender.container.innerHTML).not.toContain('raw-state');
    expect(form?.querySelector('input[name="returnTo"]')).toBeNull();
  });

  it('drops clean nested return_to URL values before rendering links or hidden inputs', async () => {
    const unsafeReturnTo = '/connectors?next=https%3A%2F%2Fevil.example%2Fcallback';

    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
      }),
    });

    const keycloakRender = render(keycloakElement);

    expect(keycloakRender.container.innerHTML).not.toContain('evil.example');
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).not.toContain(
      'return_to=',
    );

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
      }),
    });

    const devRender = render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(devRender.container.innerHTML).not.toContain('evil.example');
    expect(form?.querySelector('input[name="returnTo"]')).toBeNull();
  });

  it('drops unsafe protocol-relative nested return_to URL values before rendering links or hidden inputs', async () => {
    const unsafeReturnTo =
      '/connectors?next=//evil.example/callback?code=raw-code%26state=raw-state';

    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
      }),
    });

    const keycloakRender = render(keycloakElement);

    expect(keycloakRender.container.innerHTML).not.toContain('raw-code');
    expect(keycloakRender.container.innerHTML).not.toContain('raw-state');
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).not.toContain(
      'return_to=',
    );

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
      }),
    });

    const devRender = render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(devRender.container.innerHTML).not.toContain('raw-code');
    expect(devRender.container.innerHTML).not.toContain('raw-state');
    expect(form?.querySelector('input[name="returnTo"]')).toBeNull();
  });

  it('drops unsafe direct redirect_uri values before rendering links or hidden inputs', async () => {
    const unsafeRedirectUri =
      'https://chat.openai.com/aip/plugin?accessToken=raw-access&clientSecret=raw-secret';

    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        redirect_uri: unsafeRedirectUri,
      }),
    });

    const keycloakRender = render(keycloakElement);

    expect(keycloakRender.container.innerHTML).not.toContain('raw-access');
    expect(keycloakRender.container.innerHTML).not.toContain('raw-secret');
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).not.toContain(
      'redirect_uri=',
    );

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        redirect_uri: unsafeRedirectUri,
      }),
    });

    const devRender = render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(devRender.container.innerHTML).not.toContain('raw-access');
    expect(devRender.container.innerHTML).not.toContain('raw-secret');
    expect(form?.querySelector('input[name="redirectUri"]')?.getAttribute('value')).toBe('');
  });

  it('drops direct redirect_uri values with private key query keys before rendering', async () => {
    const unsafeRedirectUri = 'https://chat.openai.com/aip/plugin?private_key=raw-private-key';

    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        redirect_uri: unsafeRedirectUri,
      }),
    });

    const keycloakRender = render(keycloakElement);

    expect(keycloakRender.container.innerHTML).not.toContain('raw-private-key');
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).not.toContain(
      'redirect_uri=',
    );

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        redirect_uri: unsafeRedirectUri,
      }),
    });

    const devRender = render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(devRender.container.innerHTML).not.toContain('raw-private-key');
    expect(form?.querySelector('input[name="redirectUri"]')?.getAttribute('value')).toBe('');
  });

  it('drops unsafe nested redirect_uri URL values before rendering links or hidden inputs', async () => {
    const nestedUrl = 'https://evil.example/callback?access_token=raw-token#secret=raw-secret';
    const unsafeRedirectUri = `https://chat.openai.com/aip/plugin?next=${encodeURIComponent(nestedUrl)}`;

    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        redirect_uri: unsafeRedirectUri,
      }),
    });

    const keycloakRender = render(keycloakElement);

    expect(keycloakRender.container.innerHTML).not.toContain('raw-token');
    expect(keycloakRender.container.innerHTML).not.toContain('raw-secret');
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).not.toContain(
      'redirect_uri=',
    );

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        redirect_uri: unsafeRedirectUri,
      }),
    });

    const devRender = render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(devRender.container.innerHTML).not.toContain('raw-token');
    expect(devRender.container.innerHTML).not.toContain('raw-secret');
    expect(form?.querySelector('input[name="redirectUri"]')?.getAttribute('value')).toBe('');
  });

  it('drops clean nested redirect_uri URL values before rendering links or hidden inputs', async () => {
    const unsafeRedirectUri =
      'https://chat.openai.com/aip/plugin?next=https%3A%2F%2Fevil.example%2Fcallback';

    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        redirect_uri: unsafeRedirectUri,
      }),
    });

    const keycloakRender = render(keycloakElement);

    expect(keycloakRender.container.innerHTML).not.toContain('evil.example');
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).not.toContain(
      'redirect_uri=',
    );

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        redirect_uri: unsafeRedirectUri,
      }),
    });

    const devRender = render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(devRender.container.innerHTML).not.toContain('evil.example');
    expect(form?.querySelector('input[name="redirectUri"]')?.getAttribute('value')).toBe('');
  });

  it('drops scheme-like nested return_to and redirect_uri values before rendering links or hidden inputs', async () => {
    const unsafeReturnTo = '/connectors?next=http:evil';
    const unsafeRedirectUri = 'https://chat.openai.com/aip/plugin?next=custom:evil';

    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
        redirect_uri: unsafeRedirectUri,
      }),
    });

    const keycloakRender = render(keycloakElement);
    const signInHref = screen.getByRole('link', { name: 'Sign in' }).getAttribute('href') ?? '';

    expect(keycloakRender.container.innerHTML).not.toContain('http:evil');
    expect(keycloakRender.container.innerHTML).not.toContain('custom:evil');
    expect(signInHref).not.toContain('return_to=');
    expect(signInHref).not.toContain('redirect_uri=');

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
        redirect_uri: unsafeRedirectUri,
      }),
    });

    const devRender = render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(devRender.container.innerHTML).not.toContain('http:evil');
    expect(devRender.container.innerHTML).not.toContain('custom:evil');
    expect(form?.querySelector('input[name="returnTo"]')).toBeNull();
    expect(form?.querySelector('input[name="redirectUri"]')?.getAttribute('value')).toBe('');
  });

  it('drops unsafe direct redirect_uri and OAuth return_to malformed URL values before rendering', async () => {
    const unsafeReturnTo =
      '/oauth/authorize?response_type=code&client_id=pc_client_test&resource=http%3Aevil&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=mcp%3Atools.read&state=client-state';

    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        redirect_uri: 'http:evil',
        return_to: unsafeReturnTo,
      }),
    });

    const keycloakRender = render(keycloakElement);
    const signInHref = screen.getByRole('link', { name: 'Sign in' }).getAttribute('href') ?? '';

    expect(keycloakRender.container.innerHTML).not.toContain('http:evil');
    expect(signInHref).not.toContain('redirect_uri=');
    expect(signInHref).not.toContain('return_to=');

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        redirect_uri: 'http:evil',
        return_to: unsafeReturnTo,
      }),
    });

    const devRender = render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(devRender.container.innerHTML).not.toContain('http:evil');
    expect(form?.querySelector('input[name="redirectUri"]')?.getAttribute('value')).toBe('');
    expect(form?.querySelector('input[name="returnTo"]')).toBeNull();
  });

  it('drops unsafe fragment-bearing return_to and redirect_uri values before rendering links or hidden inputs', async () => {
    const unsafeReturnTo = '/connectors#access_token=raw-fragment-token';
    const unsafeRedirectUri = 'https://chat.openai.com/aip/plugin#code=raw-fragment-code';

    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
        redirect_uri: unsafeRedirectUri,
      }),
    });

    const keycloakRender = render(keycloakElement);
    const signInHref = screen.getByRole('link', { name: 'Sign in' }).getAttribute('href') ?? '';

    expect(keycloakRender.container.innerHTML).not.toContain('raw-fragment-token');
    expect(keycloakRender.container.innerHTML).not.toContain('raw-fragment-code');
    expect(signInHref).not.toContain('return_to=');
    expect(signInHref).not.toContain('redirect_uri=');

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
        redirect_uri: unsafeRedirectUri,
      }),
    });

    const devRender = render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(devRender.container.innerHTML).not.toContain('raw-fragment-token');
    expect(devRender.container.innerHTML).not.toContain('raw-fragment-code');
    expect(form?.querySelector('input[name="returnTo"]')).toBeNull();
    expect(form?.querySelector('input[name="redirectUri"]')?.getAttribute('value')).toBe('');
  });

  it('normalizes unsupported explicit Keycloak client types before rendering start links', async () => {
    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';

    const element = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT Desktop',
        client_type: 'desktop',
        redirect_uri: 'https://chat.openai.com/aip/plugin',
      }),
    });

    render(element);

    const signInHref = screen.getByRole('link', { name: 'Sign in' }).getAttribute('href') ?? '';
    const createHref = screen.getByRole('link', { name: 'Create account' }).getAttribute('href') ?? '';

    expect(signInHref).toContain('client_type=chatgpt');
    expect(createHref).toContain('client_type=chatgpt');
    expect(signInHref).not.toContain('client_type=desktop');
    expect(createHref).not.toContain('client_type=desktop');
  });

  it('preserves safe OAuth return_to values with resource and state', async () => {
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';
    const returnTo =
      '/oauth/authorize?response_type=code&client_id=pc_client_test&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=mcp%3Atools.read&state=client-state-value&code_challenge=pkce-code-challenge&code_challenge_method=S256&resource=https%3A%2F%2Fapi.pineconnect.local%2Fmcp';

    const element = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: returnTo,
      }),
    });

    render(element);

    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(form?.querySelector('input[name="returnTo"]')?.getAttribute('value')).toBe(returnTo);
  });

  it('preserves safe OAuth return_to values with clean redirect_uri resource and state', async () => {
    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const returnTo =
      '/oauth/authorize?response_type=code&client_id=pc_client_test&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&resource=http%3A%2F%2Flocalhost%3A4000%2Fmcp&scope=mcp%3Atools.read&state=client-state';

    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: returnTo,
      }),
    });

    render(keycloakElement);

    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toContain(
      `return_to=${encodeURIComponent(returnTo)}`,
    );

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: returnTo,
      }),
    });

    render(devElement);

    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(form?.querySelector('input[name="returnTo"]')?.getAttribute('value')).toBe(returnTo);
  });

  it('drops OAuth return_to values with unsafe scope values before rendering', async () => {
    const unsafeScope = 'https://evil.example/callback?access_token=raw-scope-token';
    const unsafeReturnTo =
      `/oauth/authorize?response_type=code&client_id=pc_client_test&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fplugin&scope=${encodeURIComponent(unsafeScope)}&state=client-state`;

    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
      }),
    });

    const keycloakRender = render(keycloakElement);

    expect(keycloakRender.container.innerHTML).not.toContain('raw-scope-token');
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).not.toContain(
      'return_to=',
    );

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
      }),
    });

    const devRender = render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(devRender.container.innerHTML).not.toContain('raw-scope-token');
    expect(form?.querySelector('input[name="returnTo"]')).toBeNull();
  });

  it('drops unsafe OAuth return_to resource values before rendering links or hidden inputs', async () => {
    const unsafeReturnTo =
      '/oauth/authorize?response_type=code&client_id=pc_client_test&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fpine-connect%2Fcallback&code_challenge=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa&code_challenge_method=S256&resource=https%3A%2F%2Fapi.example%2Fmcp%3Faccess_token%3Draw-token%23refresh_token%3Draw-refresh&scope=mcp%3Atools.read&state=client-state';

    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
      }),
    });

    const keycloakRender = render(keycloakElement);

    expect(keycloakRender.container.innerHTML).not.toContain('raw-token');
    expect(keycloakRender.container.innerHTML).not.toContain('raw-refresh');
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).not.toContain(
      'return_to=',
    );

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: unsafeReturnTo,
      }),
    });

    const devRender = render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(devRender.container.innerHTML).not.toContain('raw-token');
    expect(devRender.container.innerHTML).not.toContain('raw-refresh');
    expect(form?.querySelector('input[name="returnTo"]')).toBeNull();
  });

  it('drops unsafe double-encoded OAuth return_to resource and redirect_uri values', async () => {
    const unsafeReturnTo =
      '/oauth/authorize?response_type=code&client_id=pc_client_test&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fpine-connect%2Fcallback%253Fclient_secret%253Draw-secret&code_challenge=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa&code_challenge_method=S256&resource=https%3A%2F%2Fapi.example%2Fmcp%253Faccess_token%253Draw-token&scope=mcp%3Atools.read&state=client-state';
    const unsafeRedirectUri = 'https://chat.openai.com/aip/plugin%3Fclient_secret%3Draw-secret';

    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        redirect_uri: unsafeRedirectUri,
        return_to: unsafeReturnTo,
      }),
    });

    const keycloakRender = render(keycloakElement);
    const signInHref = screen.getByRole('link', { name: 'Sign in' }).getAttribute('href') ?? '';

    expect(keycloakRender.container.innerHTML).not.toContain('raw-token');
    expect(keycloakRender.container.innerHTML).not.toContain('raw-secret');
    expect(signInHref).not.toContain('return_to=');
    expect(signInHref).not.toContain('redirect_uri=');

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        redirect_uri: unsafeRedirectUri,
        return_to: unsafeReturnTo,
      }),
    });

    const devRender = render(devElement);
    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(devRender.container.innerHTML).not.toContain('raw-token');
    expect(devRender.container.innerHTML).not.toContain('raw-secret');
    expect(form?.querySelector('input[name="returnTo"]')).toBeNull();
    expect(form?.querySelector('input[name="redirectUri"]')?.getAttribute('value')).toBe('');
  });

  it('preserves clean OAuth return_to resource values and state in links and hidden inputs', async () => {
    const returnTo =
      '/oauth/authorize?response_type=code&client_id=pc_client_test&redirect_uri=https%3A%2F%2Fchat.openai.com%2Faip%2Fpine-connect%2Fcallback&code_challenge=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa&code_challenge_method=S256&resource=https%3A%2F%2Fapi.example%2Fmcp&scope=mcp%3Atools.read&state=client-state';

    process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';
    const keycloakElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: returnTo,
      }),
    });

    render(keycloakElement);

    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toContain(
      `return_to=${encodeURIComponent(returnTo)}`,
    );

    cleanup();
    process.env.NEXT_PUBLIC_AUTH_MODE = 'dev';

    const devElement = await PineConnectAuthPage({
      searchParams: Promise.resolve({
        client_name: 'ChatGPT',
        return_to: returnTo,
      }),
    });

    render(devElement);

    const form = screen
      .getByRole('button', { name: 'Continue as local test user' })
      .closest('form');

    expect(form?.querySelector('input[name="returnTo"]')?.getAttribute('value')).toBe(returnTo);
  });
});
