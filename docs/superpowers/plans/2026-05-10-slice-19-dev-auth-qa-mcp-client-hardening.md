# Slice 19 Dev Auth QA And MCP Client Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. All workers must follow `docs/engineering/agent-development-process.md`, including TDD, spec compliance review, audit compliance review, observability compliance review, code-quality review, and final verification.

**Goal:** Make local Keycloak testing and Claude/`mcp-remote` MCP OAuth compatibility reliable after the customer portal is complete.

**Architecture:** Keep production auth behavior conservative while adding local/dev-oriented controls for forcing a fresh Keycloak login during QA. Add MCP OAuth metadata aliases at the Fastify boundary so clients that probe path-scoped well-known URLs receive the same metadata as the canonical routes. Keep browser-facing code free of tokens, auth codes, callback state, and cached MCP client secrets.

**Tech Stack:** TypeScript, Fastify, Next.js App Router, Keycloak/OIDC, `openid-client`, Vitest, Testing Library, Docusaurus.

---

## Product Boundary

This slice improves developer and QA reliability only. It does not add provider registry CRUD, provider self-serve onboarding, production SSO policy decisions, or live Swiggy execution.

## Success Criteria

- A local tester can clear Pine Connect session state and Keycloak SSO state from the Account page.
- A local tester can force the next Keycloak sign-in screen when validating first-login behavior.
- Claude Desktop through `mcp-remote` can probe canonical and path-scoped MCP OAuth metadata URLs without avoidable `404` responses.
- Documentation captures the difference between Pine Connect app logout, Keycloak SSO logout, and `mcp-remote` cache reset.
- No docs, logs, tests, or UI surfaces expose OAuth codes, OAuth `state`, session cookies, MCP bearer tokens, provider tokens, or cached token file contents.

## Files

- Modify: `apps/api/src/auth/keycloak-auth-adapter.ts`
- Modify: `apps/api/src/routes/auth-route.ts`
- Modify: `apps/api/src/oauth/mcp-oauth-route.ts`
- Modify: `apps/api/src/__tests__/auth-route.test.ts`
- Modify: `apps/api/src/__tests__/mcp-oauth-route.test.ts`
- Modify: `apps/api/src/__tests__/openapi-generation.test.ts`
- Modify: `apps/web/src/app/auth/pine-connect/page.tsx`
- Modify: `apps/web/src/app/auth/pine-connect/page.test.tsx`
- Modify: `apps/web/src/components/account-view.tsx`
- Modify: `apps/web/src/components/__tests__/account-view.test.tsx`
- Modify: `apps/web/src/lib/connector-api-client.ts`
- Modify: `apps/docs/docs/validation/customer-mcp-oauth-local-evidence.md`
- Modify: `apps/docs/docs/validation/demo-readiness.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: this plan file

## Task 1: MCP OAuth Metadata Compatibility Aliases

**Files:**

- Modify: `apps/api/src/oauth/mcp-oauth-route.ts`
- Modify: `apps/api/src/__tests__/mcp-oauth-route.test.ts`
- Modify: `apps/api/src/__tests__/openapi-generation.test.ts`

- [x] **Step 1: Write failing tests for path-scoped metadata aliases**

Add tests in `apps/api/src/__tests__/mcp-oauth-route.test.ts`:

```ts
it.each([
  '/.well-known/oauth-protected-resource',
  '/.well-known/oauth-protected-resource/mcp',
  '/mcp/.well-known/oauth-protected-resource',
])('returns protected resource metadata from %s', async (url) => {
  const app = await buildTestApp();

  const response = await app.inject({ method: 'GET', url });
  const body = response.json();

  expect(response.statusCode).toBe(200);
  expect(body).toEqual({
    resource: 'http://127.0.0.1:4000/mcp',
    authorization_servers: ['http://127.0.0.1:4000'],
    bearer_methods_supported: ['header'],
    scopes_supported: ['mcp:tools.read', 'mcp:tools.call'],
  });
});

it.each([
  '/.well-known/oauth-authorization-server',
  '/.well-known/oauth-authorization-server/mcp',
  '/mcp/.well-known/oauth-authorization-server',
])('returns authorization server metadata from %s', async (url) => {
  const app = await buildTestApp();

  const response = await app.inject({ method: 'GET', url });
  const body = response.json();

  expect(response.statusCode).toBe(200);
  expect(body.issuer).toBe('http://127.0.0.1:4000');
  expect(body.authorization_endpoint).toBe('http://127.0.0.1:4000/oauth/authorize');
  expect(body.token_endpoint).toBe('http://127.0.0.1:4000/oauth/token');
  expect(body.registration_endpoint).toBe('http://127.0.0.1:4000/oauth/register');
  expect(body.scopes_supported).toEqual(['mcp:tools.read', 'mcp:tools.call']);
});
```

Run:

```bash
pnpm --filter @pine-connect/api test -- --run src/__tests__/mcp-oauth-route.test.ts
```

Expected: tests fail because the alias routes return `404`.

- [x] **Step 2: Implement metadata builders and alias route registration**

In `apps/api/src/oauth/mcp-oauth-route.ts`, extract metadata response builders:

```ts
function buildProtectedResourceMetadata(config: PineConfig) {
  return {
    resource: config.urls.mcpPublicUrl,
    authorization_servers: [config.urls.apiPublicUrl],
    bearer_methods_supported: ['header'],
    scopes_supported: supportedScopes,
  };
}

function buildAuthorizationServerMetadata(config: PineConfig) {
  return {
    issuer: config.urls.apiPublicUrl,
    authorization_endpoint: buildApiUrl(config, '/oauth/authorize'),
    token_endpoint: buildApiUrl(config, '/oauth/token'),
    registration_endpoint: buildApiUrl(config, '/oauth/register'),
    jwks_uri: buildApiUrl(config, '/oauth/jwks'),
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code'],
    token_endpoint_auth_methods_supported: ['none'],
    code_challenge_methods_supported: ['S256'],
    scopes_supported: supportedScopes,
  };
}
```

Register the canonical and alias paths with the same schema metadata:

```ts
for (const path of [
  '/.well-known/oauth-protected-resource',
  '/.well-known/oauth-protected-resource/mcp',
  '/mcp/.well-known/oauth-protected-resource',
] as const) {
  app.get(path, protectedResourceRouteOptions, () => buildProtectedResourceMetadata(config));
}

for (const path of [
  '/.well-known/oauth-authorization-server',
  '/.well-known/oauth-authorization-server/mcp',
  '/mcp/.well-known/oauth-authorization-server',
] as const) {
  app.get(path, authorizationServerRouteOptions, () => buildAuthorizationServerMetadata(config));
}
```

Only the canonical paths need to be included in generated OpenAPI docs. If alias routes appear in OpenAPI, mark them with a clear summary such as `Read MCP OAuth authorization server metadata alias`.

- [x] **Step 3: Verify focused API tests**

Run:

```bash
pnpm --filter @pine-connect/api test -- --run src/__tests__/mcp-oauth-route.test.ts
pnpm --filter @pine-connect/api test -- --run src/__tests__/openapi-generation.test.ts
```

Expected: both commands pass.

## Task 2: Force Fresh Keycloak Login For Local QA

**Files:**

- Modify: `apps/api/src/auth/keycloak-auth-adapter.ts`
- Modify: `apps/api/src/routes/auth-route.ts`
- Modify: `apps/api/src/__tests__/auth-route.test.ts`
- Modify: `apps/web/src/app/auth/pine-connect/page.tsx`
- Modify: `apps/web/src/app/auth/pine-connect/page.test.tsx`

- [x] **Step 1: Write failing API tests for `prompt=login`**

Add tests in `apps/api/src/__tests__/auth-route.test.ts`:

```ts
it('passes prompt login to Keycloak for local login QA', async () => {
  const keycloakAuthAdapter = createKeycloakAdapterMock();
  const app = await buildAuthTestApp({ keycloakAuthAdapter });

  const response = await app.inject({
    method: 'GET',
    url: '/auth/keycloak/start?mode=login&prompt=login&return_to=/connectors',
  });

  expect(response.statusCode).toBe(302);
  expect(keycloakAuthAdapter.buildAuthorizationUrl).toHaveBeenCalledWith(
    expect.objectContaining({ mode: 'login', promptLogin: true }),
  );
});

it('rejects prompt login outside login mode', async () => {
  const app = await buildAuthTestApp();

  const response = await app.inject({
    method: 'GET',
    url: '/auth/keycloak/start?mode=register&prompt=login&return_to=/connectors',
  });

  expect(response.statusCode).toBe(400);
  expect(response.json()).toEqual({
    error: 'invalid_keycloak_start_request',
    message: 'Keycloak start request contains invalid parameters.',
  });
});
```

Run:

```bash
pnpm --filter @pine-connect/api test -- --run src/__tests__/auth-route.test.ts
```

Expected: tests fail because `prompt` is not parsed or passed to the adapter.

- [x] **Step 2: Implement safe `prompt=login` parsing**

In `apps/api/src/routes/auth-route.ts`, extend `ParsedKeycloakStartQuery`:

```ts
interface ParsedKeycloakStartQuery {
  readonly mode: 'login' | 'register';
  readonly clientName: string | undefined;
  readonly clientType: string | undefined;
  readonly redirectUri: string | undefined;
  readonly scope: string | undefined;
  readonly returnTo: string | undefined;
  readonly promptLogin: boolean;
}
```

Update `parseKeycloakStartQuery` so only `prompt=login` with `mode=login` is accepted:

```ts
const prompt = readOptionalString(query, 'prompt');
if (prompt && (prompt !== 'login' || mode !== 'login')) {
  return null;
}
```

Pass the value to the adapter:

```ts
authorizationUrl = await dependencies.keycloakAuthAdapter.buildAuthorizationUrl({
  mode: parsed.mode,
  state,
  redirectUri,
  promptLogin: parsed.promptLogin,
});
```

Do not audit or log raw query strings. Audit metadata may include only:

```ts
promptLogin: parsed.promptLogin,
```

- [x] **Step 3: Add adapter support**

In `apps/api/src/auth/keycloak-auth-adapter.ts`, update the interface:

```ts
buildAuthorizationUrl(input: {
  readonly mode: 'login' | 'register';
  readonly state: string;
  readonly redirectUri: string;
  readonly promptLogin?: boolean;
}): Promise<string>;
```

Add `prompt: 'login'` only when requested:

```ts
const authorizationUrl = buildAuthorizationUrl(configuration, {
  redirect_uri: input.redirectUri,
  scope: 'openid email profile',
  state: input.state,
  response_type: 'code',
  ...(input.mode === 'register' ? { kc_action: 'register' } : {}),
  ...(input.promptLogin ? { prompt: 'login' } : {}),
});
```

- [x] **Step 4: Add web tests for force-login propagation**

In `apps/web/src/app/auth/pine-connect/page.test.tsx`, add:

```ts
it('adds prompt login to the Keycloak sign-in URL when force_login is requested', async () => {
  process.env.NEXT_PUBLIC_AUTH_MODE = 'keycloak';

  const element = await PineConnectAuthPage({
    searchParams: Promise.resolve({
      force_login: 'true',
      client_name: 'Claude Desktop',
    }),
  });

  render(element);

  const signInHref = screen.getByRole('link', { name: 'Sign in' }).getAttribute('href') ?? '';
  const createHref =
    screen.getByRole('link', { name: 'Create account' }).getAttribute('href') ?? '';

  expect(signInHref).toContain('prompt=login');
  expect(createHref).not.toContain('prompt=login');
});
```

Expected failure: `prompt=login` is absent.

- [x] **Step 5: Implement web force-login propagation**

In `apps/web/src/app/auth/pine-connect/page.tsx`, resolve a safe boolean:

```ts
const forceLogin = firstValue(params.force_login) === 'true';
```

Extend `buildKeycloakStartUrl` fields:

```ts
forceLogin: boolean;
```

Set prompt only for login mode:

```ts
if (mode === 'login' && fields.forceLogin) {
  params.set('prompt', 'login');
}
```

- [x] **Step 6: Verify focused auth tests**

Run:

```bash
pnpm --filter @pine-connect/api test -- --run src/__tests__/auth-route.test.ts
pnpm --filter @pine-connect/web test -- --run src/app/auth/pine-connect/page.test.tsx
```

Expected: both commands pass.

## Task 3: Keycloak SSO Reset From Account Page

**Files:**

- Modify: `apps/api/src/auth/keycloak-auth-adapter.ts`
- Modify: `apps/api/src/routes/auth-route.ts`
- Modify: `apps/api/src/__tests__/auth-route.test.ts`
- Modify: `apps/web/src/lib/connector-api-client.ts`
- Modify: `apps/web/src/components/account-view.tsx`
- Modify: `apps/web/src/components/__tests__/account-view.test.tsx`

- [x] **Step 1: Write failing API tests for Keycloak logout URL**

Add tests in `apps/api/src/__tests__/auth-route.test.ts`:

```ts
it('clears Pine Connect session and returns a Keycloak logout URL', async () => {
  const keycloakAuthAdapter = createKeycloakAdapterMock({
    keycloakLogoutUrl: 'http://localhost:8080/realms/pine-connect/protocol/openid-connect/logout?client_id=pine-connect-web',
  });
  const { app, sessionCookie } = await buildAuthenticatedAuthTestApp({ keycloakAuthAdapter });

  const response = await app.inject({
    method: 'POST',
    url: '/auth/keycloak/logout',
    cookies: { pine_connect_session: sessionCookie },
  });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({
    authenticated: false,
    keycloakLogoutUrl:
      'http://localhost:8080/realms/pine-connect/protocol/openid-connect/logout?client_id=pine-connect-web',
  });
  expect(response.headers['set-cookie']).toContain('pine_connect_session=');
});

it('rejects unsafe Keycloak logout return targets', async () => {
  const app = await buildAuthTestApp();

  const response = await app.inject({
    method: 'POST',
    url: '/auth/keycloak/logout',
    payload: { returnTo: 'https://evil.example/auth/pine-connect' },
  });

  expect(response.statusCode).toBe(400);
  expect(response.json()).toEqual({
    error: 'invalid_keycloak_logout_request',
    message: 'Keycloak logout request contains invalid parameters.',
  });
});
```

Run:

```bash
pnpm --filter @pine-connect/api test -- --run src/__tests__/auth-route.test.ts
```

Expected: tests fail because `/auth/keycloak/logout` does not exist.

- [x] **Step 2: Add adapter logout URL builder**

In `apps/api/src/auth/keycloak-auth-adapter.ts`, extend `KeycloakAuthAdapter`:

```ts
buildEndSessionUrl(input: {
  readonly postLogoutRedirectUri: string;
}): Promise<string>;
```

Implement for local Keycloak:

```ts
async buildEndSessionUrl(input: { readonly postLogoutRedirectUri: string }): Promise<string> {
  const logoutUrl = new URL(
    '/realms/pine-connect/protocol/openid-connect/logout',
    this.config.keycloak.issuerUrl.replace(/\/realms\/pine-connect\/?$/u, ''),
  );
  logoutUrl.searchParams.set('client_id', this.config.keycloak.clientId);
  logoutUrl.searchParams.set('post_logout_redirect_uri', input.postLogoutRedirectUri);
  return logoutUrl.toString();
}
```

If the realm name must not be hardcoded, derive the logout URL from `new URL(this.config.keycloak.issuerUrl)` by appending `/protocol/openid-connect/logout` to the issuer path.

- [x] **Step 3: Add `/auth/keycloak/logout` route**

In `apps/api/src/routes/auth-route.ts`, add:

```ts
app.post('/auth/keycloak/logout', { ... }, async (request, reply) => {
  const parsed = parseKeycloakLogoutBody(config, request.body);
  if (!parsed.valid) {
    return reply.code(400).send({
      error: 'invalid_keycloak_logout_request',
      message: 'Keycloak logout request contains invalid parameters.',
    });
  }

  const sessionCookieValue = readSessionCookie(request, config);
  if (sessionCookieValue) {
    try {
      await dependencies.authService.logout({
        requestId: request.id,
        environment: config.environment,
        sessionCookieValue,
      });
    } catch {
      return reply.code(503).send({
        error: 'logout_failed',
        message: 'Logout could not be completed. Please try again.',
      });
    }
  }

  clearSessionCookie(reply, config);
  const keycloakLogoutUrl = await dependencies.keycloakAuthAdapter.buildEndSessionUrl({
    postLogoutRedirectUri: parsed.returnTo,
  });

  return reply.send({ authenticated: false, keycloakLogoutUrl });
});
```

Default `returnTo` to:

```ts
new URL('/auth/pine-connect?force_login=true', config.urls.appBaseUrl).toString()
```

Validate `returnTo` through `resolveSafeAuthReturnTo`.

- [x] **Step 4: Write failing web tests for reset login session**

In `apps/web/src/components/__tests__/account-view.test.tsx`, add:

```ts
it('resets the Keycloak login session from the account page', async () => {
  const assign = vi.fn();
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { assign },
  });

  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          authenticated: true,
          user: { email: 'user@example.com', displayName: 'User Example', roles: ['end_user'] },
        }),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          authenticated: false,
          keycloakLogoutUrl:
            'http://localhost:8080/realms/pine-connect/protocol/openid-connect/logout?client_id=pine-connect-web',
        }),
    });
  vi.stubGlobal('fetch', fetchMock);

  render(<AccountView />);

  fireEvent.click(await screen.findByRole('button', { name: 'Reset login session' }));

  await waitFor(() => {
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:4000/auth/keycloak/logout',
      expect.objectContaining({ method: 'POST', credentials: 'include' }),
    );
  });
  expect(assign).toHaveBeenCalledWith(
    'http://localhost:8080/realms/pine-connect/protocol/openid-connect/logout?client_id=pine-connect-web',
  );
});
```

Expected failure: button and API client method do not exist.

- [x] **Step 5: Implement web API client and Account action**

In `apps/web/src/lib/connector-api-client.ts`, add:

```ts
export interface KeycloakLogoutResponse extends SessionResponse {
  readonly keycloakLogoutUrl: string;
}

export async function logoutKeycloakSession(): Promise<KeycloakLogoutResponse> {
  return fetchJson('/auth/keycloak/logout', { method: 'POST' }, isKeycloakLogoutResponse);
}
```

Add `keycloakLogoutUrl` validation:

```ts
function isKeycloakLogoutResponse(value: unknown): value is KeycloakLogoutResponse {
  return (
    isSessionResponse(value) &&
    isJsonObject(value) &&
    typeof value.keycloakLogoutUrl === 'string' &&
    value.keycloakLogoutUrl.length > 0
  );
}
```

In `AccountView`, add a second button:

```tsx
<button
  className="auth-secondary-action"
  disabled={isLoggingOut}
  onClick={() => void handleKeycloakLogout()}
  type="button"
>
  Reset login session
</button>
```

`handleKeycloakLogout` calls `logoutKeycloakSession()` and redirects to
`result.keycloakLogoutUrl`.

- [x] **Step 6: Verify focused logout tests**

Run:

```bash
pnpm --filter @pine-connect/api test -- --run src/__tests__/auth-route.test.ts
pnpm --filter @pine-connect/web test -- --run src/components/__tests__/account-view.test.tsx
```

Expected: both commands pass.

## Task 4: Documentation And Validation Runbook Updates

**Files:**

- Modify: `apps/docs/docs/validation/customer-mcp-oauth-local-evidence.md`
- Modify: `apps/docs/docs/validation/demo-readiness.md`
- Modify: `docs/product/2026-05-05-pine-connect-phase-tracker.md`
- Modify: this plan file

- [x] **Step 1: Update validation docs**

Update `apps/docs/docs/validation/customer-mcp-oauth-local-evidence.md` with:

- Keycloak reset button behavior.
- `prompt=login` behavior.
- Metadata alias compatibility paths.
- Claude Desktop cache reset steps.

Do not include any real authorization code, OAuth `state`, token, cookie, or cached file contents.

- [x] **Step 2: Update demo readiness docs**

Update `apps/docs/docs/validation/demo-readiness.md` with a short section:

```markdown
## Keycloak QA Logout

For local Keycloak testing, use **Reset login session** on the Account page when
you need the next sign-in to show the Keycloak login page. **Sign out** clears
only the Pine Connect browser session and may keep Keycloak SSO active.
```

- [x] **Step 3: Update phase tracker**

Add to the active tracker:

```markdown
- Slice 19 adds local Keycloak QA logout, force-login support, and MCP OAuth metadata aliases for Claude/`mcp-remote` compatibility.
```

- [x] **Step 4: Run docs verification**

Run:

```bash
pnpm --filter @pine-connect/docs typecheck
pnpm --filter @pine-connect/docs build
```

Expected: both commands pass.

## Task 5: Full Verification And Review

**Files:**

- All files changed by Tasks 1-4.

- [x] **Step 1: Run API verification**

```bash
pnpm --filter @pine-connect/api test
pnpm --filter @pine-connect/api typecheck
pnpm --filter @pine-connect/api lint
```

Expected: all commands pass.

- [x] **Step 2: Run web verification**

```bash
pnpm --filter @pine-connect/web test
pnpm --filter @pine-connect/web typecheck
pnpm --filter @pine-connect/web lint
pnpm --filter @pine-connect/web build
```

Expected: all commands pass.

- [x] **Step 3: Run compliance reviews**

Record in this plan:

```text
Audit eligibility: applicable because this slice changes auth logout and OAuth metadata behavior.
Audit compliance: passed only if logout/session mutations emit existing safe auth audit events or are explicitly covered by existing session logout audit paths.
Observability eligibility: applicable because this slice changes API auth routes and MCP OAuth metadata route compatibility.
Observability compliance: passed only if logs contain route/request IDs and no sensitive query values, auth codes, states, cookies, or tokens.
Spec compliance: passed only if every success criterion in this plan is implemented.
Code quality review: passed only if route aliases share metadata builders and UI logout logic does not duplicate unsafe redirect handling.
```

Recorded result:

```text
Audit eligibility: applicable because this slice changes auth logout and OAuth metadata behavior.
Audit compliance: passed. Keycloak start records only safe boolean prompt-login metadata; Keycloak SSO reset reuses the existing session logout path when a Pine Connect session cookie is present; static metadata aliases do not create audit-relevant state changes.
Observability eligibility: applicable because this slice changes API auth routes and MCP OAuth metadata route compatibility.
Observability compliance: passed. No raw query strings, auth codes, OAuth state, session cookies, bearer tokens, provider tokens, or cached token file contents are logged or documented; Fastify request logging remains the route/request boundary.
Spec compliance: passed. Subagent spec reviewers passed metadata aliases, Keycloak logout/force-login API behavior, and customer portal/docs behavior.
Code quality review: passed for Slice 19 scope after review fixes. Metadata aliases share builders, alias OpenAPI output is hidden, UI logout/reset behavior uses the API client instead of duplicating redirect validation, stale Pine Connect session cookies are cleared during Keycloak SSO reset, and the generated OpenAPI logout request body is explicitly optional.
```

- [x] **Step 4: Commit**

```bash
git add apps/api apps/web apps/docs docs/product docs/superpowers/plans/2026-05-10-slice-19-dev-auth-qa-mcp-client-hardening.md
git commit -m "feat: harden local auth QA and MCP metadata"
```

Expected: focused Slice 19 commit on the Slice 19 worktree branch.
